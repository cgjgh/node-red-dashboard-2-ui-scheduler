/* global RED, jQuery */
(function ($) {
    $.widget('custom.combobox', {
        _create: function () {
            const that = this
            this.input = this.element
            this.input.addClass('red-ui-typedInput-input')
            this.elementDiv = $(this.input).wrap('<div>').parent().addClass('red-ui-typedInput-input-wrap')
            this.uiSelect = $(this.elementDiv).wrap($('<div>', { style: this.options.style })).parent()

            const attrStyle = this.options.style || this.element.attr('style')
            this.uiWidth = this.input.outerWidth()
            this.input.css('paddingLeft', 5)

            let m
            if ((m = /width\s*:\s*(calc\s*\(.*\)|\d+(%|px))/i.exec(attrStyle)) !== null) {
                this.input.css('width', 'calc(100% - 4px)')
                this.uiSelect.width(m[1])
                this.uiWidth = null
            } else {
                this.uiSelect.width(this.uiWidth)
            }

            ['Right', 'Left'].forEach(function (d) {
                const margin = that.element.css('margin' + d)
                that.uiSelect.css('margin' + d, margin)
                that.input.css('margin' + d, 1)
            })

            this.uiSelect.addClass('red-ui-typedInput-container')

            this.input.on('change', function () {
                that.validate()
            })

            this.button = $('<button tabindex="0" class="red-ui-typedInput-option-expand" style="display:inline-block;width: 20px"><span class="red-ui-typedInput-option-caret"><i class="red-ui-typedInput-icon fa fa-caret-down"></i></span></button>').appendTo(this.uiSelect)
            this.button.on('click', function (event) {
                event.preventDefault()
                event.stopPropagation()
                that._showDropdownMenu()
            }).on('keydown', function (evt) {
                if (evt.keyCode === 40 /* down */) {
                    that._showDropdownMenu()
                }
                evt.stopPropagation()
            }).on('blur', function () {
                that.uiSelect.removeClass('red-ui-typedInput-focus')
            }).on('focus', function () {
                that.uiSelect.addClass('red-ui-typedInput-focus')
            })
            this.menu = this._createMenu(this.options.menu)
        },
        _createMenu: function (options) {
            if (typeof RED !== 'undefined' && RED._cron_plus_debug) console.debug('combobox -> _createMenu  options:', options)
            const that = this
            this.disarmClick = false
            options = options || {}
            const menu = $('<div>').addClass('red-ui-typedInput-options red-ui-editor-dialog')
            const callback = options.options ? options.options.callback : null
            const beforeSelect = options.options ? options.options.beforeSelect : null
            const menuItems = options.menu || []
            menuItems.forEach(function (opt) {
                if (typeof opt === 'string') {
                    opt = { value: opt, label: opt }
                }
                const op = $('<a href="#"></a>').attr('value', opt.value).appendTo(menu)
                if (opt.label) {
                    op.text(opt.label)
                }
                if (opt.title) {
                    op.prop('title', opt.title)
                }
                if (opt.icon) {
                    if (opt.icon.indexOf('<') === 0) {
                        $(opt.icon).prependTo(op)
                    } else if (opt.icon.indexOf('/') !== -1) {
                        $('<img>', { src: opt.icon, style: 'margin-right: 4px; height: 18px;' }).prependTo(op)
                    } else {
                        $('<i>', { class: 'red-ui-typedInput-icon ' + opt.icon }).prependTo(op)
                    }
                } else {
                    op.css({ paddingLeft: '18px' })
                }
                if (!opt.icon && !opt.label) {
                    op.text(opt.value)
                }

                op.on('click', function (event) {
                    event.preventDefault()
                    event.stopPropagation()
                    let cancel = false
                    if (beforeSelect) {
                        cancel = beforeSelect(opt)
                    }
                    if (!cancel) {
                        if (callback) {
                            that.value(callback(opt.value))
                        } else {
                            that.value(opt.value)
                        }
                    }

                    that._hideMenu(menu)
                })
            })
            menu.css({ display: 'none' })
            menu.appendTo(document.body)

            menu.on('keydown', function (evt) {
                if (evt.keyCode === 40 /* down */) {
                    evt.preventDefault()
                    $(this).children(':focus').next().trigger('focus')
                } else if (evt.keyCode === 38 /* up */) {
                    evt.preventDefault()
                    $(this).children(':focus').prev().trigger('focus')
                } else if (evt.keyCode === 27 /* escape */) {
                    evt.preventDefault()
                    that._hideMenu(menu)
                }
                evt.stopPropagation()
            })
            return menu
        },
        _showDropdownMenu: function () {
            if (this.menu) {
                this.menu.css({
                    minWidth: this.uiSelect.width()
                })
                this._showMenu(this.menu, this.button)
            }
        },
        _hideMenu: function (menu) {
            $(document).off('mousedown.red-ui-typedInput-close-property-select')
            menu.hide()
            menu.css({
                height: 'auto'
            })
            this.input.trigger('focus')
        },
        _showMenu: function (menu, relativeTo) {
            if (this.disarmClick) {
                this.disarmClick = false
                return
            }
            const that = this
            const pos = this.uiSelect.offset()
            const height = this.uiSelect.height()
            const menuHeight = menu.height()
            const menuWidth = menu.width()
            let top = (height + pos.top)
            let left = pos.left
            if (left + menuWidth > $(window).width()) {
                left -= (left + menuWidth) - $(window).width() + 5
            }
            if (top + menuHeight > $(window).height()) {
                top -= (top + menuHeight) - $(window).height() + 5
            }
            if (top < 0) {
                menu.height(menuHeight + top)
                top = 0
            }
            menu.css({
                top: top + 'px',
                left: left + 'px'
            })
            menu.slideDown(100)
            this._delay(function () {
                that.uiSelect.addClass('red-ui-typedInput-focus')
                $(document).on('mousedown.red-ui-typedInput-close-property-select', function (event) {
                    if (!$(event.target).closest(menu).length) {
                        that._hideMenu(menu)
                    }
                    if ($(event.target).closest(relativeTo).length) {
                        that.disarmClick = true
                        event.preventDefault()
                    }
                })
            })
        },
        _destroy: function () {
            if (this.menu) {
                this.menu.remove()
            }
            this.button.remove()
            this.element.unwrap()
            this.element.unwrap()
            this.input.removeClass('red-ui-typedInput-input')
        },
        value: function (value) {
            const that = this
            if (!arguments.length) {
                return that.input.val()
            } else {
                that.input.val(value)
                that.validate()
            }
        },
        validate: function () {
            let ok
            const value = this.value()
            const _validate = this.options.validate
            if (!_validate || typeof _validate !== 'function') {
                ok = true
            } else {
                ok = _validate(value)
            }
            if (ok) {
                this.uiSelect.removeClass('input-error')
            } else {
                this.uiSelect.addClass('input-error')
            }
            return ok
        },
        showMenu: function () {
            this.button.show()
        },
        hideMenu: function () {
            this.button.hide()
        },
        show: function () {
            this.uiSelect.show()
        },
        hide: function () {
            this.uiSelect.hide()
        }
    })
}(jQuery))
